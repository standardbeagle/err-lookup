# Each case is a one-module project of its own under cases/.
v=$(sed -n '/starter-parent/{n;s/.*>\(.*\)<.*/\1/p;}' pom.xml)
n=0
new() { n=$((n+1)); d=cases/$n; mkdir -p "$d/src/main/java/com/example" "$d/src/test/java/com/example"; src=$d/src/main/java/com/example
  sed -e '/<packaging>/d' -e '/<modules>/,/<\/modules>/d' -e 's#  <build>#  <dependencies><dependency><groupId>org.springframework.boot</groupId><artifactId>spring-boot-starter</artifactId></dependency></dependencies>\n  <build>#' pom.xml > "$d/pom.xml"; }
say() { out=$( (cd "$d" && mvn -q ${2:-spring-boot:run}) 2>&1 )
  if printf '%s' "$out" | grep -q '^hello from'; then r="runs, prints $(printf '%s\n' "$out" | grep '^hello from' | head -1)"
  else r=$(printf '%s\n' "$out" | grep -m1 'ERROR' | sed 's/.*Failed to execute goal [^ ]* ([^)]*) on project [^:]*: //; s/ -> \[Help.*//; s/\x1b\[[0-9;]*m//g; s/^\[ERROR\] //'); fi
  printf '{"on":"Spring Boot %s","call":"%s","result":"%s"}\n' "$v" "$1" "$(printf '%s' "${r:-exits without an error}" | sed 's/\\/\\\\/g; s/"/\\"/g')"; }
new; cp App.java "$src/"; say "App.java in src/main/java/com/example"
new; cp App.java "$d/src/main/"; say "App.java in src/main, not under java"
new; mkdir -p "$d/src/com/example"; cp App.java "$d/src/com/example/"; say "App.java in src/com/example"
new; cp App.java "$d/src/test/java/com/example/"; say "App.java in src/test/java"
new; sed 's/void main(String\[\] args)/void main(String args)/' App.java | sed 's/, args)/, new String[0])/' > "$src/App.java"; say "main(String args), without the brackets"
new; sed 's/public static void main/static void main/' App.java > "$src/App.java"; say "main without public"
new; sed 's/public static void main/public void main/' App.java > "$src/App.java"; say "main without static"
new; cp App.java "$src/"; sed 's/class App /class Other /; s/App\.class/Other.class/; s/from App/from Other/' App.java > "$src/Other.java"; say "two classes with main and @SpringBootApplication"
new; cp App.java "$src/"; sed 's/@SpringBootApplication//; s/class App /class Tool /; s/from App/from Tool/; /SpringApplication.run/d' App.java > "$src/Tool.java"; say "a second main, in a class without the annotation"
new; mkdir -p "$d/src/main/java"; sed '/SpringApplication/d; /SpringBootApplication/d; s/public static void main.*/int one() { return 1; }/; /System.out/,/^    }/d' App.java > "$src/App.java"; say "a library with no main, mvn package" "package -DskipTests"
new; cp App.java "$src/"; sed -i 's#<artifactId>parent</artifactId>#<artifactId>parent</artifactId>#; s#  <packaging>.*##; s#^  <build>#  <properties><start-class>com.example.Missing</start-class></properties>\n  <build>#' "$d/pom.xml"; say "start-class names a class that isn't there"
